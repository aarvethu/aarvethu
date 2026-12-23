@flow:AUTH-LOGIN-PARTNER @role:public @ui-verified
Feature: Sign in as a guide or college partner
  As a partner I want to sign in with my email and a one-time code so that I can open my own console.

  Background:
    Given I am signed out and I open the "Log in" page

  Scenario: Partner chooses their role tab
    When I choose "Continue as partner →"
    Then I see the tabs "Guide" and "College Partner"
    And "Guide" is selected by default unless I came from a college link
    And I see "← Back to student sign-in"

  Scenario: College partner signs in
    When I choose "College Partner"
    And I enter my official institutional email
    And I choose "Continue"
    Then I see "Verification code" and choose "Verify & Continue"
    Then I arrive in my college console

  Scenario: Partner email is not registered yet
    When I verify the code for an email that has no account for this role
    Then I see "This email isn't registered for this role yet. Create an account to continue."
    And I see "Continue college registration" or "Continue guide onboarding"
    And "← Use a different email" lets me start again

  Scenario: Email belongs to another role
    When the email belongs to another role
    Then I see "This email is registered as" that role
    And I am sent to that role's console instead
    And I am told to use that role to sign in

  Scenario: A free mail address is used for a college partner
    When I enter a personal mail address on the "College Partner" tab
    Then I see that an official institutional email is required
    And no code is sent

  Scenario: Partner entered an invalid email
    When I choose "Continue" with an incomplete email
    Then I see "Please enter a valid email"
