@flow:STU-APPS-CANCEL @role:student @ui-verified
Feature: Request admission cancellation
  As an admitted student I want to cancel my admission so that the college starts the refund process.

  Background:
    Given I am signed in as a student and I open the "My Applications" page

  Scenario: Student requests cancellation
    When I choose "More actions" and then "Request admission cancellation"
    Then I see "Cancel admission?" with "College refund policy applies"
    When I confirm with "Request cancellation"
    Then I see "Submitting…" while it saves
    And the cancellation request is recorded on the application

  Scenario: Student keeps the admission
    When I choose "Keep admission"
    Then the dialog closes and my admission stays confirmed

  Scenario: Cancellation window has passed
    Given the college cancellation window has ended
    Then cancellation is not offered, or the request is refused with the college policy explained

  Scenario: Requesting fails
    Given the request cannot be saved
    Then I see the error message
    And my admission stays confirmed
