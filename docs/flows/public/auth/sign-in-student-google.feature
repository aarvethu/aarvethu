@flow:AUTH-LOGIN-GOOGLE @role:public @ui-verified
Feature: Sign in as a student with Google
  As a student I want to sign in with my Google account so that I can reach my student console quickly and safely.

  Background:
    Given I am signed out and I open the "Log in" page

  Scenario: Visitor sees the student sign-in page
    Then I see the heading "Welcome back"
    And I see "Continue with Google to sign in to your student account."
    And I see the "Continue with Google" button and the divider "or continue with email"
    And I see "New student?" with "Create an account" and "Continue as partner →"

  Scenario: Student signs in with Google
    When I choose "Continue with Google"
    And I pick my Google account
    And my account is new
    Then my student account is created automatically and I arrive at my student dashboard
    And I see "Account created." with a prompt to continue with Google using my email

  Scenario: Student is sent to the mobile check first
    Given my account has no verified mobile number
    When I sign in with Google
    Then the "Verify your mobile" page opens before my console

  Scenario: Google sign-in is cancelled or fails
    When I close the Google account picker without choosing an account
    Then I stay on the login page with no account created
    And when the connection fails I see "The service is unavailable. Check your connection and try again."
