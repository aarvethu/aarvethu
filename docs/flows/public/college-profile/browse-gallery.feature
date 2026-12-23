@flow:PUB-COL-PROFILE-GALLERY @role:public @ui-verified
Feature: Browse the campus photo gallery
  As a visitor I want to open and step through campus photos so that I can see the college.

  Background:
    Given I am signed out and I open a college profile from the search results

  Scenario: Visitor opens the gallery
    When I choose the "Gallery" tab or the photo strip on the profile
    Then the photos are shown under "Gallery"

  Scenario: Visitor steps through photos
    Given the gallery is open
    When I choose "Next photo"
    Then the next photo is shown
    And choosing "Previous photo" goes back

  Scenario: Visitor closes the gallery
    When I choose "Close gallery" or press Escape
    Then the full-screen gallery closes and I return to the profile

  Scenario: No photos have been published
    Given the college has no photos
    Then I see "No gallery photos yet" with "This college has not published campus photos."
