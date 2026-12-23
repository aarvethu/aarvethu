@flow:AUTH-LOGIN-STUDENT-EMAIL @role:public @ui-verified
Feature: Sign in as a student with an email code
  As a student I want a one-time code emailed to me so that I can sign in without a password.

  Background:
    Given I am signed out and I open the "Log in" page and choose the email option

  Scenario: Student requests a code
    When I see "Sign in with your email — we'll send a one-time code."
    And I type my email in "Email"
    And I choose "Send code"
    Then I see "Verification code"
    And I see "If an account exists for this role, we've emailed a code. It expires in 10 minutes."
    And I see "Never share this code. AARVETHU staff will never call to ask for it."

  Scenario: Student enters the code
    When I type the code in "Verification code"
    And I choose "Verify & sign in"
    Then I arrive in my student console

  Scenario: Student leaves the email or code empty
    When I choose "Send code" with an invalid email
    Then I see "Please enter a valid email"
    And when I choose "Verify & sign in" without a code I see "Enter the code sent to your email."

  Scenario: Student asks for another code
    When the wait finishes I choose "Resend code"
    Then a new code is sent and the button shows "Resend code in" and the seconds while it waits
    And if sending fails I see "Could not resend the code"

  Scenario: Too many attempts
    Given I request codes too often
    Then I see "Too many requests — please wait a moment and try again."
