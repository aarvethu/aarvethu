@flow:AUTH-VERIFY-MOBILE @role:public @ui-verified
Feature: Verify a student mobile number
  As a signed-in student I want to verify my mobile number so that I can use the platform and receive important updates.

  Background:
    Given I am signed in as a student without a verified mobile and I open the "Verify your mobile" page

  Scenario: Student verifies a mobile number
    Then I see "Verify your mobile" and "We need a verified mobile number before you can use the platform."
    When I type my number in "Mobile number" and choose "Send code"
    Then I see "Sending…" and then "Verification code"
    When I type the code and choose "Verify mobile"
    Then I see "Verifying..." and I am taken to my student dashboard

  Scenario: Student enters an invalid number or empty code
    When I choose "Send code" with fewer than 10 digits
    Then I see "Enter a valid 10-digit Indian mobile number."
    And when I choose "Verify mobile" without a code I see "Enter the code sent to your mobile."

  Scenario: Student signs out instead
    When I choose "Sign out"
    Then I am signed out and returned to the login page

  Scenario: Visitor who is not signed in
    Given I am signed out
    When I open the "Verify your mobile" page
    Then I am sent to the login page
