@flow:PUB-FOUNDING100-REGISTER @role:public @ui-verified
Feature: Submit a Founding 100+ registration
  As a college representative I want to register for the Founding 100+ campaign so that my institution can be considered among the first partners.

  Background:
    Given I am signed out and I open the "Founding 100+" page

  Scenario: Visitor reads the campaign and the form
    Then I see the steps "Register your institution", "Complete your profile" and "Founding placement"
    And I see what to prepare under "Have these details ready": "Institution details and official email", "Authorised representative details", "Campus location and address" and "An email for your college portal login"
    And I see the form sections "Institution details", "Official representative", "Location" and "Set your College Portal login"
    And I see the button "Join as a Founding Partner"

  Scenario: Representative registers the institution
    When I fill the institution form, verify the official emails and agree to the terms
    And I choose "Join as a Founding Partner"
    Then I see "Registering…" while it saves
    And I see the confirmation that my institution was registered
    And the login page opens for the college tab

  Scenario: Founding status is not automatic
    Then I am told "An early start for your college partnership."
    And I read "Registration is not automatic founding acceptance."
    And I can return to "All partner options" or "Standard college registration. No separate sign-up."

  Scenario: Form is incomplete
    When I submit without filling the required fields
    Then the first missing item is named, such as "Institution name is required."
    And I see "Please agree to the terms to continue." when the terms are unticked

  Scenario: Registration request fails
    Given registration cannot complete
    When I choose "Join as a Founding Partner"
    Then I see "Registration failed." or the reason given
    And the form stays filled so I can try again
